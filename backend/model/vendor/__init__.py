"""Team modules from A2 that the frozen champion needs at load and scoring time.

- ``upgrade_support``: the pipeline classes referenced by the pickle and the feature builder.
- ``ai4cyber``: the BAF missing-value cleaning step and its constants.

They are copied from the A2 repository (see each module's docstring for the exact path and commit)
rather than installed, because the A2 code is not a published package and the pickle depends on the
module name ``upgrade_support``. ``model.bundle`` registers that alias before unpickling.
"""
